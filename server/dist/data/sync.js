"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.prisma = void 0;
exports.syncStockList = syncStockList;
exports.syncKline = syncKline;
exports.syncHotStocksKline = syncHotStocksKline;
exports.syncMarketBrief = syncMarketBrief;
exports.runFullSync = runFullSync;
// 数据同步服务 - 定时更新股票数据
const client_1 = require("@prisma/client");
const axios_1 = __importDefault(require("axios"));
const indicators_1 = require("../services/indicators");
const prisma = new client_1.PrismaClient();
exports.prisma = prisma;
const EASTMONEY_BASE = 'https://push2.eastmoney.com/api/qt';
// 获取A股全部股票列表
async function syncStockList() {
    console.log('[数据同步] 开始同步股票列表...');
    try {
        // 沪市
        const shRes = await axios_1.default.get(`${EASTMONEY_BASE}/clist.np`, {
            params: {
                fltt: 2,
                fs: 'm:1+t:2,m:1+t:23', // 沪市A股
                fields: 'f12,f14,f100,f9,f23,f20',
                pn: 1,
                pz: 500
            }
        });
        // 深市
        const szRes = await axios_1.default.get(`${EASTMONEY_BASE}/clist.np`, {
            params: {
                fltt: 2,
                fs: 'm:0+t:6,m:0+t:80', // 深市A股
                fields: 'f12,f14,f100,f9,f23,f20',
                pn: 1,
                pz: 500
            }
        });
        const shStocks = shRes.data?.data?.diff || [];
        const szStocks = szRes.data?.data?.diff || [];
        const allStocks = [...shStocks, ...szStocks];
        let count = 0;
        for (const item of allStocks) {
            const code = item.f12;
            const name = item.f14;
            if (!code || !name)
                continue;
            await prisma.stock.upsert({
                where: { code },
                create: {
                    code,
                    name,
                    market: code.startsWith('6') ? 'sh' : 'sz',
                    industry: item.f100 || '',
                    pe: item.f9 || null,
                    pb: item.f23 || null,
                    marketCap: item.f20 ? item.f20 / 100000000 : null
                },
                update: {
                    name,
                    industry: item.f100 || '',
                    pe: item.f9 || null,
                    pb: item.f23 || null,
                    marketCap: item.f20 ? item.f20 / 100000000 : null
                }
            });
            count++;
        }
        console.log(`[数据同步] 股票列表同步完成，共 ${count} 只`);
        return count;
    }
    catch (error) {
        console.error('[数据同步] 股票列表同步失败:', error);
        return 0;
    }
}
// 同步单只股票K线
async function syncKline(code, market = 'sh', days = 120) {
    try {
        const stock = await prisma.stock.findUnique({ where: { code } });
        if (!stock) {
            console.log(`[数据同步] 股票不存在: ${code}`);
            return 0;
        }
        const secid = market === 'sh' ? `1.${code}` : `0.${code}`;
        const res = await axios_1.default.get('https://push2his.eastmoney.com/api/qt/stock/kline/get', {
            params: {
                secid,
                fields1: 'f1,f2,f3,f4,f5,f6',
                fields2: 'f51,f52,f53,f54,f55,f56,f57',
                klt: 101,
                fqt: 1,
                end: '20500000',
                lmt: days
            }
        });
        const klines = res.data?.data?.klines || [];
        if (klines.length === 0)
            return 0;
        // 提取价格数据用于计算指标
        const closes = [];
        const highs = [];
        const lows = [];
        const parsed = klines.map((line) => {
            const [date, open, close, high, low, volume, amount] = line.split(',');
            closes.push(parseFloat(close));
            highs.push(parseFloat(high));
            lows.push(parseFloat(low));
            return {
                date,
                open: parseFloat(open),
                close: parseFloat(close),
                high: parseFloat(high),
                low: parseFloat(low),
                volume: parseFloat(volume),
                amount: parseFloat(amount)
            };
        });
        // 计算技术指标
        const ma5 = (0, indicators_1.calcMA)(closes, 5);
        const ma10 = (0, indicators_1.calcMA)(closes, 10);
        const ma20 = (0, indicators_1.calcMA)(closes, 20);
        const { dif, dea, macd } = (0, indicators_1.calcMACD)(closes);
        const { k, d, j } = (0, indicators_1.calcKDJ)(highs, lows, closes);
        let count = 0;
        for (let i = 0; i < parsed.length; i++) {
            const item = parsed[i];
            await prisma.kline.upsert({
                where: {
                    stockId_date: { stockId: stock.id, date: item.date }
                },
                create: {
                    stockId: stock.id,
                    date: item.date,
                    open: item.open,
                    close: item.close,
                    high: item.high,
                    low: item.low,
                    volume: item.volume,
                    amount: item.amount,
                    ma5: ma5[i],
                    ma10: ma10[i],
                    ma20: ma20[i],
                    macd: macd[i],
                    kdjK: k[i],
                    kdjD: d[i],
                    kdjJ: j[i]
                },
                update: {
                    open: item.open,
                    close: item.close,
                    high: item.high,
                    low: item.low,
                    volume: item.volume,
                    amount: item.amount,
                    ma5: ma5[i],
                    ma10: ma10[i],
                    ma20: ma20[i],
                    macd: macd[i],
                    kdjK: k[i],
                    kdjD: d[i],
                    kdjJ: j[i]
                }
            });
            count++;
        }
        return count;
    }
    catch (error) {
        console.error(`[数据同步] K线同步失败 ${code}:`, error);
        return 0;
    }
}
// 批量同步热门股票K线
async function syncHotStocksKline() {
    console.log('[数据同步] 开始同步热门股票K线...');
    // 获取市值前50的股票
    const stocks = await prisma.stock.findMany({
        where: { marketCap: { gt: 0 } },
        orderBy: { marketCap: 'desc' },
        take: 50
    });
    let total = 0;
    for (const stock of stocks) {
        const count = await syncKline(stock.code, stock.market);
        total += count;
        console.log(`[数据同步] ${stock.code} ${stock.name}: ${count}条`);
        // 避免请求过快
        await new Promise(r => setTimeout(r, 300));
    }
    console.log(`[数据同步] K线同步完成，共 ${total} 条`);
    return total;
}
// 同步市场简报数据
async function syncMarketBrief() {
    console.log('[数据同步] 开始同步市场简报...');
    try {
        const today = new Date().toISOString().slice(0, 10);
        // 大盘指数
        const indexRes = await axios_1.default.get(`${EASTMONEY_BASE}/ulist.np`, {
            params: {
                fltt: 2,
                secids: '1.000001,0.399001,0.399006',
                fields: 'f12,f14,f2,f3'
            }
        });
        const indexes = indexRes.data?.data?.diff || [];
        const shIndex = indexes.find((i) => i.f12 === '000001')?.f2 || 0;
        const szIndex = indexes.find((i) => i.f12 === '399001')?.f2 || 0;
        const cybIndex = indexes.find((i) => i.f12 === '399006')?.f2 || 0;
        // 北向资金 (简化处理)
        const northMoney = 0; // 需要其他接口
        // 生成简报
        const summary = generateSummary(shIndex, szIndex, cybIndex);
        const suggestion = generateSuggestion(shIndex, cybIndex);
        const brief = await prisma.marketBrief.upsert({
            where: { date: today },
            create: {
                date: today,
                shIndex,
                szIndex,
                cybIndex,
                upCount: 2500,
                downCount: 2200,
                limitUp: 40,
                limitDown: 15,
                northMoney,
                hotSectors: JSON.stringify(['AI算力', '新能源', '医药']),
                summary,
                suggestion
            },
            update: {
                shIndex,
                szIndex,
                cybIndex,
                summary,
                suggestion
            }
        });
        console.log('[数据同步] 市场简报同步完成');
        return brief;
    }
    catch (error) {
        console.error('[数据同步] 市场简报同步失败:', error);
        return null;
    }
}
// 生成市场总结
function generateSummary(sh, sz, cyb) {
    const shChange = sh > 3200 ? '上涨' : sh < 3100 ? '下跌' : '震荡';
    return `今日上证指数${shChange}，收于${sh.toFixed(2)}点。深证成指收于${sz.toFixed(2)}，创业板指收于${cyb.toFixed(2)}。市场整体交投活跃，建议关注结构性机会。`;
}
// 生成操作建议
function generateSuggestion(sh, cyb) {
    if (sh > 3300) {
        return '大盘处于高位，建议控制仓位，谨慎追高，关注低位补涨板块。';
    }
    else if (sh < 3000) {
        return '大盘处于低位，可适当分批建仓，重点关注优质蓝筹和成长股。';
    }
    else {
        return '大盘震荡整理，建议保持5成左右仓位，高抛低吸，关注热点轮动。';
    }
}
// 完整数据同步流程
async function runFullSync() {
    console.log('========== 开始完整数据同步 ==========');
    const startTime = Date.now();
    // 1. 同步股票列表
    await syncStockList();
    // 2. 同步热门股票K线
    await syncHotStocksKline();
    // 3. 同步市场简报
    await syncMarketBrief();
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`========== 数据同步完成，耗时 ${duration}秒 ==========`);
}

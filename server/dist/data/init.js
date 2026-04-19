"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.initMockData = initMockData;
// 初始化模拟数据
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
// 模拟股票数据 - A股热门股票
const mockStocks = [
    { code: '600519', name: '贵州茅台', market: 'sh', industry: '白酒', pe: 28.5, pb: 8.2, marketCap: 21000 },
    { code: '000858', name: '五粮液', market: 'sz', industry: '白酒', pe: 22.3, pb: 5.1, marketCap: 5800 },
    { code: '601318', name: '中国平安', market: 'sh', industry: '保险', pe: 8.2, pb: 0.9, marketCap: 7200 },
    { code: '000001', name: '平安银行', market: 'sz', industry: '银行', pe: 5.1, pb: 0.6, marketCap: 2100 },
    { code: '600036', name: '招商银行', market: 'sh', industry: '银行', pe: 6.8, pb: 0.9, marketCap: 8500 },
    { code: '300750', name: '宁德时代', market: 'sz', industry: '新能源', pe: 35.2, pb: 4.5, marketCap: 9800 },
    { code: '002594', name: '比亚迪', market: 'sz', industry: '新能源车', pe: 42.1, pb: 6.2, marketCap: 6200 },
    { code: '688981', name: '中芯国际', market: 'sh', industry: '半导体', pe: 65.3, pb: 3.8, marketCap: 4500 },
    { code: '002475', name: '立讯精密', market: 'sz', industry: '消费电子', pe: 25.6, pb: 4.1, marketCap: 2800 },
    { code: '300059', name: '东方财富', market: 'sz', industry: '互联网金融', pe: 32.4, pb: 5.8, marketCap: 2500 },
    { code: '601012', name: '隆基绿能', market: 'sh', industry: '光伏', pe: 18.5, pb: 2.8, marketCap: 1800 },
    { code: '002415', name: '海康威视', market: 'sz', industry: '安防', pe: 22.1, pb: 3.5, marketCap: 3200 },
    { code: '600900', name: '长江电力', market: 'sh', industry: '电力', pe: 25.8, pb: 2.1, marketCap: 5600 },
    { code: '000333', name: '美的集团', market: 'sz', industry: '家电', pe: 14.2, pb: 3.2, marketCap: 4200 },
    { code: '000651', name: '格力电器', market: 'sz', industry: '家电', pe: 8.5, pb: 1.8, marketCap: 2200 },
    { code: '603259', name: '药明康德', market: 'sh', industry: '医药', pe: 28.6, pb: 4.2, marketCap: 2100 },
    { code: '300760', name: '迈瑞医疗', market: 'sz', industry: '医疗器械', pe: 35.8, pb: 8.5, marketCap: 3800 },
    { code: '002304', name: '洋河股份', market: 'sz', industry: '白酒', pe: 18.2, pb: 3.8, marketCap: 1600 },
    { code: '000568', name: '泸州老窖', market: 'sz', industry: '白酒', pe: 24.5, pb: 6.2, marketCap: 2800 },
    { code: '601166', name: '兴业银行', market: 'sh', industry: '银行', pe: 4.8, pb: 0.5, marketCap: 3200 },
];
// 生成模拟K线数据
function generateMockKlines(basePrice, days = 60) {
    const klines = [];
    let price = basePrice;
    const now = new Date();
    for (let i = days; i >= 0; i--) {
        const date = new Date(now);
        date.setDate(date.getDate() - i);
        // 跳过周末
        if (date.getDay() === 0 || date.getDay() === 6)
            continue;
        // 随机波动 -3% 到 +3%
        const change = (Math.random() - 0.5) * 0.06;
        price = price * (1 + change);
        const open = price * (1 + (Math.random() - 0.5) * 0.02);
        const close = price;
        const high = Math.max(open, close) * (1 + Math.random() * 0.015);
        const low = Math.min(open, close) * (1 - Math.random() * 0.015);
        const volume = Math.floor(Math.random() * 1000000 + 100000);
        const amount = volume * price / 10000;
        klines.push({
            date: date.toISOString().slice(0, 10),
            open,
            close,
            high,
            low,
            volume,
            amount
        });
    }
    return klines;
}
// 计算技术指标
function calcMA(prices, period) {
    const result = [];
    for (let i = 0; i < prices.length; i++) {
        if (i < period - 1) {
            result.push(null);
        }
        else {
            const sum = prices.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
            result.push(sum / period);
        }
    }
    return result;
}
async function initMockData() {
    console.log('[初始化] 开始插入模拟数据...');
    // 清空现有数据
    await prisma.kline.deleteMany();
    await prisma.stock.deleteMany();
    // 插入股票
    let stockCount = 0;
    for (const stock of mockStocks) {
        await prisma.stock.create({
            data: stock
        });
        stockCount++;
    }
    console.log(`[初始化] 插入 ${stockCount} 只股票`);
    // 插入K线
    let klineCount = 0;
    for (const stock of mockStocks) {
        const dbStock = await prisma.stock.findUnique({ where: { code: stock.code } });
        if (!dbStock)
            continue;
        // 估算一个合理的基础价格
        const basePrice = stock.marketCap / 100; // 简单估算
        const klines = generateMockKlines(basePrice, 120);
        // 计算指标
        const closes = klines.map(k => k.close);
        const highs = klines.map(k => k.high);
        const lows = klines.map(k => k.low);
        const ma5 = calcMA(closes, 5);
        const ma10 = calcMA(closes, 10);
        const ma20 = calcMA(closes, 20);
        for (let i = 0; i < klines.length; i++) {
            await prisma.kline.create({
                data: {
                    stockId: dbStock.id,
                    ...klines[i],
                    ma5: ma5[i],
                    ma10: ma10[i],
                    ma20: ma20[i]
                }
            });
            klineCount++;
        }
    }
    console.log(`[初始化] 插入 ${klineCount} 条K线`);
    // 插入今日市场简报
    const today = new Date().toISOString().slice(0, 10);
    await prisma.marketBrief.upsert({
        where: { date: today },
        create: {
            date: today,
            shIndex: 3256.78,
            szIndex: 10580.42,
            cybIndex: 2185.35,
            upCount: 2856,
            downCount: 1982,
            limitUp: 48,
            limitDown: 12,
            northMoney: 42.5,
            hotSectors: JSON.stringify(['AI算力', '新能源', '半导体', '医药']),
            summary: '今日A股三大指数集体收涨，上证指数涨0.68%报3256.78点，深证成指涨0.92%，创业板指涨1.15%。两市成交额1.12万亿元，北向资金净流入42.5亿元。AI算力、新能源板块领涨，市场情绪回暖。',
            suggestion: '大盘企稳回升，建议保持5-6成仓位，关注AI算力、新能源等热门板块龙头，注意控制追高风险。'
        },
        update: {}
    });
    console.log(`[初始化] 市场简报已生成`);
    console.log('[初始化] 模拟数据初始化完成！');
}
// 直接运行
if (require.main === module) {
    initMockData()
        .then(() => prisma.$disconnect())
        .catch(e => {
        console.error(e);
        prisma.$disconnect();
        process.exit(1);
    });
}

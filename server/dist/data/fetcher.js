"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchMarketIndex = fetchMarketIndex;
exports.fetchStockList = fetchStockList;
exports.fetchKline = fetchKline;
exports.fetchNorthMoney = fetchNorthMoney;
exports.fetchUpDownCount = fetchUpDownCount;
exports.fetchFullMarketBrief = fetchFullMarketBrief;
// 股票数据采集模块
const axios_1 = __importDefault(require("axios"));
// 东方财富 API 配置
const EASTMONEY_BASE = 'https://push2.eastmoney.com/api/qt';
// 获取大盘指数
async function fetchMarketIndex() {
    try {
        // 上证指数、深证成指、创业板指
        const secids = ['1.000001', '0.399001', '0.399006'];
        const codes = secids.join(',');
        const res = await axios_1.default.get(`${EASTMONEY_BASE}/ulist.np`, {
            params: {
                fltt: 2,
                secids: codes,
                fields: 'f12,f14,f2,f3,f4,f5,f6'
            }
        });
        if (res.data?.data?.diff) {
            return res.data.data.diff.map((item) => ({
                code: item.f12,
                name: item.f14,
                price: item.f2,
                change: item.f3,
                volume: item.f5,
                amount: item.f6
            }));
        }
        return [];
    }
    catch (error) {
        console.error('[数据采集] 获取大盘指数失败:', error);
        return null;
    }
}
// 获取A股列表
async function fetchStockList(market = 'sh') {
    try {
        const marketCode = market === 'sh' ? 1 : market === 'sz' ? 0 : 2;
        const res = await axios_1.default.get(`${EASTMONEY_BASE}/clist.np`, {
            params: {
                fltt: 2,
                fs: `m:${marketCode}`,
                fields: 'f12,f14,f2,f3,f20,f9,f116,f100',
                pn: 1,
                pz: 100
            }
        });
        if (res.data?.data?.diff) {
            return res.data.data.diff.map((item) => ({
                code: item.f12,
                name: item.f14,
                price: item.f2,
                change: item.f3,
                marketCap: item.f20 ? item.f20 / 100000000 : 0, // 转换为亿
                pe: item.f9,
                pb: item.f23,
                industry: item.f100
            }));
        }
        return [];
    }
    catch (error) {
        console.error('[数据采集] 获取股票列表失败:', error);
        return [];
    }
}
// 获取单只股票K线数据
async function fetchKline(code, market = 'sh', days = 60) {
    try {
        const secid = market === 'sh' ? `1.${code}` : `0.${code}`;
        const res = await axios_1.default.get(`https://push2his.eastmoney.com/api/qt/stock/kline/get`, {
            params: {
                secid,
                fields1: 'f1,f2,f3,f4,f5,f6',
                fields2: 'f51,f52,f53,f54,f55,f56,f57',
                klt: 101, // 日K
                fqt: 1, // 前复权
                end: '20500000',
                lmt: days
            }
        });
        if (res.data?.data?.klines) {
            return res.data.data.klines.map((line) => {
                const [date, open, close, high, low, volume, amount] = line.split(',');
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
        }
        return [];
    }
    catch (error) {
        console.error(`[数据采集] 获取K线失败 ${code}:`, error);
        return [];
    }
}
// 获取北向资金
async function fetchNorthMoney() {
    try {
        const res = await axios_1.default.get('https://push2.eastmoney.com/api/qt/stock/fflow/kline/get', {
            params: {
                lmt: 1,
                klt: 101,
                secid: '1.000001',
                fields1: 'f1,f2,f3,f7',
                fields2: 'f51,f52,f53,f54,f55,f56,f57,f58'
            }
        });
        if (res.data?.data?.klines) {
            const latest = res.data.data.klines[0];
            const parts = latest.split(',');
            return {
                date: parts[0],
                northIn: parseFloat(parts[1]) / 100000000, // 转换为亿
                northOut: parseFloat(parts[2]) / 100000000,
                northNet: parseFloat(parts[3]) / 100000000
            };
        }
        return null;
    }
    catch (error) {
        console.error('[数据采集] 获取北向资金失败:', error);
        return null;
    }
}
// 获取涨跌分布
async function fetchUpDownCount() {
    try {
        const res = await axios_1.default.get(`${EASTMONEY_BASE}/ulist.np`, {
            params: {
                fltt: 2,
                secids: '1.000001',
                fields: 'f12,f14,f2,f3,f124,f1'
            }
        });
        // 这里需要另一个接口获取涨跌家数
        // 暂时返回模拟数据
        return {
            upCount: 2850,
            downCount: 1980,
            limitUp: 45,
            limitDown: 12
        };
    }
    catch (error) {
        console.error('[数据采集] 获取涨跌分布失败:', error);
        return null;
    }
}
// 完整的市场简报数据
async function fetchFullMarketBrief() {
    const [index, north, updown] = await Promise.all([
        fetchMarketIndex(),
        fetchNorthMoney(),
        fetchUpDownCount()
    ]);
    return {
        index,
        north,
        updown,
        timestamp: new Date().toISOString()
    };
}

"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncUSStocks = syncUSStocks;
exports.syncUSKlines = syncUSKlines;
exports.saveUSStocksToDB = saveUSStocksToDB;
exports.saveUSKlinesToDB = saveUSKlinesToDB;
exports.runUSSync = runUSSync;
// 美股数据同步服务
const child_process_1 = require("child_process");
const util_1 = require("util");
const client_1 = require("@prisma/client");
const path_1 = __importDefault(require("path"));
const execAsync = (0, util_1.promisify)(child_process_1.exec);
const prisma = new client_1.PrismaClient();
const SCRIPTS_DIR = path_1.default.join(__dirname, '../../scripts');
// 同步美股行情
async function syncUSStocks() {
    const { stdout } = await execAsync(`python3 ${SCRIPTS_DIR}/us_stock_sync.py --type quote 2>&1 | grep -A10000 '^\\['`, { env: process.env });
    try {
        return JSON.parse(stdout);
    }
    catch (e) {
        console.error('JSON解析失败:', e);
        return [];
    }
}
// 同步美股K线
async function syncUSKlines(symbol, days = 60) {
    const { stdout } = await execAsync(`python3 ${SCRIPTS_DIR}/us_stock_sync.py --type kline --symbol ${symbol} 2>&1`, { env: process.env, maxBuffer: 1024 * 1024 * 10 } // 10MB buffer
    );
    // 提取JSON数组（K线数据是数组格式）
    const jsonMatch = stdout.match(/\[\s*\{[\s\S]*\}\s*\]/);
    if (!jsonMatch) {
        console.error('未找到K线JSON数据:', stdout.substring(0, 500));
        return [];
    }
    try {
        const klines = JSON.parse(jsonMatch[0]);
        return klines;
    }
    catch (e) {
        console.error('K线JSON解析失败:', e);
        return [];
    }
}
// 保存美股到数据库
async function saveUSStocksToDB(quotes) {
    let saved = 0;
    for (const q of quotes) {
        if (!q.price)
            continue;
        // 保存到Stock表，用市场前缀区分
        await prisma.stock.upsert({
            where: { code: q.symbol },
            create: {
                code: q.symbol,
                name: q.name,
                market: 'US',
                industry: q.industry,
                pe: null,
                marketCap: 0,
            },
            update: {
                name: q.name,
                industry: q.industry,
            }
        });
        saved++;
    }
    return saved;
}
// 保存美股K线到数据库
async function saveUSKlinesToDB(symbol, klines) {
    const stock = await prisma.stock.findUnique({ where: { code: symbol } });
    if (!stock)
        return 0;
    let saved = 0;
    for (const k of klines) {
        await prisma.kline.upsert({
            where: {
                stockId_date: {
                    stockId: stock.id,
                    date: k.date
                }
            },
            create: {
                stockId: stock.id,
                date: k.date,
                open: k.open,
                high: k.high,
                low: k.low,
                close: k.close,
                volume: k.volume,
                amount: k.turnover
            },
            update: {
                open: k.open,
                high: k.high,
                low: k.low,
                close: k.close,
                volume: k.volume,
                amount: k.turnover
            }
        });
        saved++;
    }
    return saved;
}
// 完整同步美股数据
async function runUSSync() {
    console.log('[美股同步] 开始同步...');
    // 1. 同步行情
    const quotes = await syncUSStocks();
    const quotesSaved = await saveUSStocksToDB(quotes);
    console.log(`[美股同步] 保存 ${quotesSaved} 只股票行情`);
    // 2. 同步K线（只同步前5只）
    let klinesSaved = 0;
    const symbols = ['AAPL.US', 'MSFT.US', 'NVDA.US', 'GOOGL.US', 'TSLA.US'];
    for (const symbol of symbols) {
        try {
            const klines = await syncUSKlines(symbol);
            const saved = await saveUSKlinesToDB(symbol, klines);
            klinesSaved += saved;
            console.log(`[美股同步] ${symbol}: ${saved} 条K线`);
        }
        catch (e) {
            console.error(`[美股同步] ${symbol} 失败:`, e);
        }
    }
    return { quotes: quotesSaved, klines: klinesSaved };
}

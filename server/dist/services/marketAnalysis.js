"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchMarketNews = searchMarketNews;
exports.analyzeMarketSignals = analyzeMarketSignals;
exports.generateDailyBrief = generateDailyBrief;
// 市场信息分析服务 - 支持多数据源
const axios_1 = __importDefault(require("axios"));
// Brave API (可选，有key时优先使用)
const BRAVE_API_KEY = process.env.BRAVE_API_KEY || '';
// 备用：使用 DuckDuckGo Lite 搜索
const DDG_API = 'https://lite.duckduckgo.com/lite/';
// 政策关键词
const POLICY_KEYWORDS = {
    bullish: ['降息', '降准', '利好', '扶持', '补贴', '减税', 'IPO', '注册制', '扩容', '养老金', '保险资金'],
    bearish: ['减持', '监管', '收紧', '扩容', '风险', '退市', '处罚', '问询', '核查']
};
// 行业映射
const SECTOR_KEYWORDS = {
    '新能源': ['新能源', '光伏', '锂电', '电动车', '碳中和', '储能'],
    '半导体': ['半导体', '芯片', '集成电路', '光刻机', 'AI芯片'],
    '医药': ['医药', '医疗器械', '创新药', '疫苗', '中药'],
    '消费': ['消费', '白酒', '食品', '家电', '汽车'],
    '金融': ['银行', '保险', '证券', '金融', '降息', '降准'],
    '地产': ['房地产', '地产', '限购', '房贷', '城镇化'],
    '互联网': ['互联网', '平台', '电商', '云计算', 'AI', '大模型']
};
// 宏观经济关键词
const MACRO_KEYWORDS = {
    positive: ['GDP', '增长', '复苏', '向好', '超预期', '突破', '新高'],
    negative: ['下行', '衰退', '放缓', '低于预期', '萎缩', '危机']
};
/**
 * 使用 DuckDuckGo Lite 搜索（免费，无需API Key）
 */
async function searchDDG(query, count = 10) {
    try {
        const response = await axios_1.default.get(DDG_API, {
            params: { q: query },
            timeout: 10000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; bot/1.0)'
            }
        });
        // DuckDuckGo Lite 返回 HTML，需要解析
        const html = response.data;
        const results = [];
        // 简单解析 DuckDuckGo 结果
        const linkRegex = /<a class="result-link"[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g;
        const snippetRegex = /<a class="result-link"[^>]*>([^<]*)<\/a>[\s\S]*?<span class="result-snippet"[^>]*>([\s\S]*?)<\/span>/g;
        let match;
        let idx = 0;
        while ((match = linkRegex.exec(html)) !== null && idx < count) {
            const url = match[1];
            const title = match[2].trim();
            results.push({
                title,
                url,
                description: '',
                published_time: new Date().toISOString()
            });
            idx++;
        }
        return results;
    }
    catch (error) {
        console.error('DDG搜索失败:', error);
        return getMockNews(query);
    }
}
/**
 * 搜索市场相关信息
 */
async function searchMarketNews(query, count = 10) {
    // 优先使用 Brave API
    if (BRAVE_API_KEY) {
        try {
            const response = await axios_1.default.get('https://api.search.brave.com/res/v1/web/search', {
                params: { q: query, count },
                headers: { 'X-Subscription-Token': BRAVE_API_KEY },
                timeout: 8000
            });
            return response.data.web?.results?.map((r) => ({
                title: r.title,
                url: r.url,
                description: r.description,
                published_time: r.published_time
            })) || [];
        }
        catch (error) {
            console.warn('Brave API 失败，切换到 DuckDuckGo:', error);
        }
    }
    // 备用：使用 DuckDuckGo Lite
    return searchDDG(query, count);
}
/**
 * 分析新闻并生成信号
 */
async function analyzeMarketSignals() {
    const signals = [];
    // 1. 搜索A股政策新闻
    const policyNews = await searchMarketNews('A股 政策 监管 2026', 10);
    const policySignal = analyzePolicyNews(policyNews);
    if (policySignal)
        signals.push(policySignal);
    // 2. 搜索宏观经济新闻
    const macroNews = await searchMarketNews('中国 经济 GDP 通胀 2026', 10);
    const macroSignal = analyzeMacroNews(macroNews);
    if (macroSignal)
        signals.push(macroSignal);
    // 3. 搜索行业动态
    const sectorNews = await searchMarketNews('行业 板块 投资 机会 2026', 10);
    const sectorSignal = analyzeSectorNews(sectorNews);
    if (sectorSignal)
        signals.push(sectorSignal);
    return signals;
}
/**
 * 分析政策新闻
 */
function analyzePolicyNews(news) {
    if (news.length === 0)
        return null;
    let bullishScore = 0;
    let bearishScore = 0;
    const titles = [];
    for (const item of news) {
        const title = item.title || '';
        titles.push(title);
        for (const kw of POLICY_KEYWORDS.bullish) {
            if (title.includes(kw))
                bullishScore++;
        }
        for (const kw of POLICY_KEYWORDS.bearish) {
            if (title.includes(kw))
                bearishScore++;
        }
    }
    const direction = bullishScore > bearishScore ? 'bullish' : bearishScore > bullishScore ? 'bearish' : 'neutral';
    const impact = Math.abs(bullishScore - bearishScore) >= 3 ? 'high' : Math.abs(bullishScore - bearishScore) >= 1 ? 'medium' : 'low';
    // 提取相关行业
    const relatedSectors = extractSectors(titles.join(' '));
    return {
        type: 'policy',
        direction,
        title: `政策面${direction === 'bullish' ? '利好' : direction === 'bearish' ? '利空' : '中性'}`,
        summary: `检测到${news.length}条相关政策新闻`,
        impact,
        relatedSectors,
        timestamp: new Date()
    };
}
/**
 * 分析宏观经济
 */
function analyzeMacroNews(news) {
    if (news.length === 0)
        return null;
    let positiveScore = 0;
    let negativeScore = 0;
    for (const item of news) {
        const text = (item.title + ' ' + item.description).toLowerCase();
        for (const kw of MACRO_KEYWORDS.positive) {
            if (text.includes(kw.toLowerCase()))
                positiveScore++;
        }
        for (const kw of MACRO_KEYWORDS.negative) {
            if (text.includes(kw.toLowerCase()))
                negativeScore++;
        }
    }
    const direction = positiveScore > negativeScore ? 'bullish' : negativeScore > positiveScore ? 'bearish' : 'neutral';
    const impact = Math.abs(positiveScore - negativeScore) >= 3 ? 'high' : 'medium';
    return {
        type: 'economy',
        direction,
        title: `宏观经济${direction === 'bullish' ? '向好' : direction === 'bearish' ? '承压' : '平稳'}`,
        summary: `经济数据相关新闻分析`,
        impact,
        relatedSectors: [],
        timestamp: new Date()
    };
}
/**
 * 分析行业热点
 */
function analyzeSectorNews(news) {
    if (news.length === 0)
        return null;
    const sectorCount = {};
    for (const item of news) {
        const text = item.title + ' ' + (item.description || '');
        const sectors = extractSectors(text);
        for (const sector of sectors) {
            sectorCount[sector] = (sectorCount[sector] || 0) + 1;
        }
    }
    // 找出最热的行业
    const sorted = Object.entries(sectorCount).sort((a, b) => b[1] - a[1]);
    const topSector = sorted[0];
    if (!topSector || topSector[1] < 2)
        return null;
    return {
        type: 'sentiment',
        direction: 'neutral',
        title: `市场热点: ${topSector[0]}`,
        summary: `${topSector[0]}相关消息较多，关注持续性`,
        impact: 'medium',
        relatedSectors: [topSector[0]],
        timestamp: new Date()
    };
}
/**
 * 从文本中提取行业
 */
function extractSectors(text) {
    const sectors = [];
    for (const [sector, keywords] of Object.entries(SECTOR_KEYWORDS)) {
        for (const kw of keywords) {
            if (text.includes(kw)) {
                if (!sectors.includes(sector))
                    sectors.push(sector);
                break;
            }
        }
    }
    return sectors;
}
/**
 * 生成每日市场简报
 */
async function generateDailyBrief() {
    const signals = await analyzeMarketSignals();
    // 综合评分
    let score = 0;
    for (const sig of signals) {
        if (sig.direction === 'bullish')
            score += sig.impact === 'high' ? 3 : sig.impact === 'medium' ? 2 : 1;
        if (sig.direction === 'bearish')
            score -= sig.impact === 'high' ? 3 : sig.impact === 'medium' ? 2 : 1;
    }
    let recommendation = '观望';
    if (score >= 3)
        recommendation = '积极做多';
    else if (score >= 1)
        recommendation = '适度乐观';
    else if (score <= -3)
        recommendation = '谨慎防守';
    else if (score <= -1)
        recommendation = '保持谨慎';
    const summary = signals.length > 0
        ? `今日共${signals.length}条信号，综合评分${score > 0 ? '+' : ''}${score}`
        : '今日无显著信号';
    return { signals, summary, recommendation };
}
// 模拟数据（当API不可用时）
function getMockNews(query) {
    return [
        { title: `${query} - 市场分析`, description: '暂无最新消息', url: '#' },
        { title: '关注政策变化', description: '建议关注宏观政策走向', url: '#' }
    ];
}
exports.default = {
    searchMarketNews,
    analyzeMarketSignals,
    generateDailyBrief
};

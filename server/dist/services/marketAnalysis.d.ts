export interface MarketSignal {
    type: 'policy' | 'economy' | 'sentiment' | 'risk';
    direction: 'bullish' | 'bearish' | 'neutral';
    title: string;
    summary: string;
    impact: 'high' | 'medium' | 'low';
    relatedSectors: string[];
    timestamp: Date;
}
/**
 * 搜索市场相关信息
 */
export declare function searchMarketNews(query: string, count?: number): Promise<any[]>;
/**
 * 分析新闻并生成信号
 */
export declare function analyzeMarketSignals(): Promise<MarketSignal[]>;
/**
 * 生成每日市场简报
 */
export declare function generateDailyBrief(): Promise<{
    signals: MarketSignal[];
    summary: string;
    recommendation: string;
}>;
declare const _default: {
    searchMarketNews: typeof searchMarketNews;
    analyzeMarketSignals: typeof analyzeMarketSignals;
    generateDailyBrief: typeof generateDailyBrief;
};
export default _default;
//# sourceMappingURL=marketAnalysis.d.ts.map
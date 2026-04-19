/**
 * 模拟盘配置 - 总经理决策
 * 更新时间: 2026-03-01
 */
export declare const CN_STOCKS: ({
    code: string;
    name: string;
    strategy: string;
    allocation: number;
    gridSpacing: number;
    stopLoss?: undefined;
} | {
    code: string;
    name: string;
    strategy: string;
    allocation: number;
    stopLoss: number;
    gridSpacing?: undefined;
})[];
export declare const US_STOCKS: {
    code: string;
    name: string;
    strategy: string;
    allocation: number;
    callOTM: number;
}[];
export declare const MOCK_PRICES: Record<string, number>;
export declare function getMockPrice(code: string): number;
//# sourceMappingURL=simStocks.d.ts.map
export interface BacktestConfig {
    startDate: string;
    endDate: string;
    initialCapital: number;
    stockCodes: string[];
    strategy: 'ma' | 'rsi' | 'macd' | 'pe' | 'combo';
}
export interface BacktestResult {
    trades: Trade[];
    metrics: PerformanceMetrics;
    equityCurve: EquityPoint[];
}
export interface Trade {
    date: string;
    symbol: string;
    type: 'buy' | 'sell';
    price: number;
    quantity: number;
    amount: number;
    reason: string;
}
export interface EquityPoint {
    date: string;
    totalValue: number;
    cash: number;
    positions: number;
}
export interface PerformanceMetrics {
    totalReturn: number;
    annualizedReturn: number;
    sharpeRatio: number;
    maxDrawdown: number;
    winRate: number;
    profitFactor: number;
    totalTrades: number;
    avgHoldingDays: number;
    avg: number;
    maxProfit: number;
    maxLoss: number;
}
export declare function runBacktest(config: BacktestConfig): Promise<BacktestResult>;
export declare function quickBacktest(code: string, strategy?: string): Promise<BacktestResult>;
declare const _default: {
    runBacktest: typeof runBacktest;
    quickBacktest: typeof quickBacktest;
};
export default _default;
//# sourceMappingURL=backtest.d.ts.map